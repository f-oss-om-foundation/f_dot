# frozen_string_literal: true

=begin

  cubicus.rb

  f_dot cubicus.

  created by i2097i

=end

module FDot
  module Based
    class Cubicus
      include Singleton

      VALID_KEYS = [
        :controls,
        :display,
        :input,
        :f_dot_go,
        :"index.html",
        :javascript,
        :stylesheets,
        :projector,
        :projector_input
      ]

      attr_accessor :ws_thread
      attr_accessor :controls
      attr_accessor :original_stdout
      attr_accessor :projector_writeback

      GO_SERVER_BASENAME = "f_dot.go"

      def initialize
        self.ws_thread = nil
        self.controls = {}
        self.projector_writeback = Proc.new{|data| puts "implement me"}
      end

      def start_ws_thread
        self.class.run_exit_cleanup!

        prepare_f_dot_go!

        go_server_path = self.class.path_for_file(:f_dot_go)

        self.original_stdout = $stdout
        raise "missing ENV['LOCAL_THREEJS']!" if ENV["LOCAL_THREEJS"].nil? ||
          !Dir.exist?(ENV["LOCAL_THREEJS"])

        go_server_run_command = [
          "LOCAL_THREEJS=#{ENV["LOCAL_THREEJS"]}",
          "#{go_server_path} > #{go_server_path}.log 2>&1 &"
        ].join(" ")

        self.ws_thread = Thread.new do
          puts "starting go server..."
          puts go_server_run_command.gsub(File.expand_path(Dir.pwd), "")
          FDot::Based::Interface.instance.display_mode = FDot::DISPLAY_MODES[:websockets]
          system(go_server_run_command)
          $stdout.reopen(self.class.path_for_file(:display), "w")
          $stdout.sync = true
          while FDot::Based::Cubicus.is_running? do
            sleep(4)
            unless FDot::Based::Cubicus.is_running?
              puts "restarting in ws_thread..."
              puts go_server_run_command.gsub(File.expand_path(Dir.pwd), "")
              system(go_server_run_command)
            end
          end
        end

      end

      def self.run_exit_cleanup!
        puts __method__
        # do not run if not using websockets
        return unless FDot::Based::Interface.instance.display_mode == FDot::DISPLAY_MODES[:websockets]

        # do not run if in one_move mode
        if FDot::Based::Processor.instance.processing_mode == FDot::Based::Processor::MODES[:one_move]
          FDot::Based::Processor.instance.processing_mode = FDot::Based::Processor::MODES[:default]
          return
        end

        self.write_open_system!
        ps_aux_f_dot_pids.each{|i| puts `kill -3 #{i}`}
        self.instance.ws_thread&.exit
        self.instance.ws_thread&.kill
        self.instance.ws_thread = nil
        if $stdout != self.instance.original_stdout
          $stdout = self.instance.original_stdout
        end
      end

      def self.is_running?
        self.ps_aux_f_dot_pids.count > 1
      end

      def self.check_projector_input!
        if File.exist?(self.path_for_file(:projector_input))
          raise "missing projector_writeback!" if self.instance.projector_writeback.nil?
          projector_input = File.read(self.path_for_file(:projector_input))
          if !projector_input.nil? &&
            !projector_input.empty? &&
            projector_input.kind_of?(String)

            self.instance.projector_writeback.call(
              JSON.parse(projector_input)
            )
            FileUtils.rm_rf(self.path_for_file(:projector_input))
            system("curl -s http://localhost:8080/ready")
          end
        end
      end

      def self.read_input!
        # clear last projector
        FileUtils.rm_rf(self.path_for_file(:projector))

        self.check_projector_input!

        unless File.exist?(self.path_for_file(:input))
          raise "invalid #{__method__} file does not exist at #{self.path_for_file(:input)}!"
        end

        input = JSON.parse(File.read(self.path_for_file(:input)))
        raise "invalid input uuid!" unless self.instance.controls.keys.include?(input["uuid"])

        control = self.instance.controls[input["uuid"]]
        raise "invalid control! #{input["uuid"]}" if control.nil? || !control.kind_of?(Hash)

        if control[:type].nil?
          # :name, :value hash
          return self.instance.controls[input["uuid"]][:value]
        else
          # assert input contains "new_value"
          raise "missing new_value for #{control[:name]} control!" if input["new_value"].nil? ||
            !input["new_value"].kind_of?(String)

          return input["new_value"]
        end
      end

      def self.write_open_system!
        # write current display
        $stdout.sync = true
        $stdout.flush

        # write current controls
        File.open(self.path_for_file(:controls), "w") do |f|
          f.write(self.instance.controls.map{|k, v|
            v.merge({uuid: k})
          }.to_json)
          f.fsync
        end

        # clear last input
        FileUtils.rm_rf(self.path_for_file(:input))

        system("curl -s http://localhost:8080/ready")
        $stdout.reopen(FDot::Based::Cubicus.path_for_file(:display), "w")
      end

      def self.project_open_system(data, projector_writeback)
        self.instance.projector_writeback = projector_writeback

        # write current projection data
        File.open(self.path_for_file(:projector), "w") do |f|
          f.write(data.to_json)
          f.fsync
        end
      end

      def self.update_with(controls)
        input_value = nil
        Thread.new{
          FDot::Based::Cubicus.instance.controls = {}
          controls.each{|c|
            control_uuid = FDot::Based.generate_uuid
            FDot::Based::Cubicus.instance.controls[control_uuid] = c
          }

          FDot::Based::Cubicus.write_open_system!

          # wait for user input
          while !File.exist?(FDot::Based::Cubicus.path_for_file(:input)) ||
            (File.read(FDot::Based::Cubicus.path_for_file(:input)) || "").empty?

            FDot::Based::Cubicus.check_projector_input!
            sleep(0.1)
          end

          input_value = FDot::Based::Cubicus.read_input!
        }.join

        yield(input_value)
      end

      private

      def self.ps_aux_f_dot_pids
        `ps aux | grep f_dot_go | awk '{print $2}'`.split("\n")
      end

      def prepare_f_dot_go!
        go_directory = File.join(
          FDot.gem_directory, "lib/go"
        )
        go_file_path = File.join(
          go_directory, FDot::Based::Cubicus::GO_SERVER_BASENAME
        )
        puts __method__
        puts "go_directory: #{go_directory}"
        puts "go_file_path: #{go_file_path}"

        raise "#{go_file_path} is not a valid file path!" unless File.exist?(go_file_path)

        f_dot_space_path_logable = FDot::Based.f_dot_space_path.gsub(
          File.expand_path(Dir.pwd), ""
        )
        puts "ensure index.html exists in .f_dot directory:"
        puts "(File.join(go_directory, 'index.html'), #{f_dot_space_path_logable})"
        FileUtils.cp(File.join(go_directory, "index.html"), FDot::Based.f_dot_space_path)

        puts "ensure .f_dot/javascript directory exists:"
        puts "(File.join(go_directory, 'javascript'), #{f_dot_space_path_logable})"
        FileUtils.cp_r(File.join(go_directory, "javascript"), FDot::Based.f_dot_space_path)

        puts "ensure .f_dot/stylesheets directory exists:"
        puts "(File.join(go_directory, 'stylesheets'), #{f_dot_space_path_logable})"
        FileUtils.cp_r(File.join(go_directory, "stylesheets"), FDot::Based.f_dot_space_path)

        if File.exist?(self.class.path_for_file(:f_dot_go))
          FileUtils.rm_rf(self.class.path_for_file(:f_dot_go))
          FileUtils.rm_rf("#{self.class.path_for_file(:f_dot_go)}.log")
        end

        puts "go build"
        puts "binary output file: #{f_dot_space_path_logable}/f_dot_go"
        system("go build -C #{go_directory} -o #{self.class.path_for_file(:f_dot_go)} #{go_file_path}")

        raise "failed to build #{self.class.path_for_file(:f_dot_go)}!" unless File.exist?(self.class.path_for_file(:f_dot_go))
      end

      def self.path_for_file(cubicus_file_key)
        cubicus_file_key = cubicus_file_key.to_sym
        raise "invalid cubicus_file_key!" unless FDot::Based::Cubicus::VALID_KEYS.include?(cubicus_file_key)

        File.join(FDot::Based.f_dot_space_path, cubicus_file_key.to_s)
      end

    end
  end
end
