Feature: Colour scheme across the app

  @REQ-044
  Scenario: Every page follows my system's colour scheme until I choose one
    Given I made a comic from the article "https://example.com/article"
    And I have never chosen a theme
    When I open my library, the comic's workspace and the Reader with a light and then a dark colour scheme on my system
    Then each page is light, then dark, without a reload
    And the "Appearance" group in Settings shows "System" chosen

  @REQ-419-5
  Scenario: The reader follows my choice
    Given I made a comic from the article "https://example.com/article"
    And my system asks for a dark colour scheme
    And I chose "Light" in the "Appearance" group in Settings
    When I read it
    Then the reader is light

  @REQ-419-7
  Scenario: The downloaded comic follows the system of whoever opens it
    Given I made a comic from the article "https://example.com/article"
    And I chose "Dark" in the "Appearance" group in Settings
    When I download it and open the file with a light, then a dark colour scheme on my system
    Then the file is light, then dark
    And it has no theme control
