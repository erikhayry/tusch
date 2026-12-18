Feature: Colour theme

  @REQ-419-7
  Scenario: The downloaded comic follows the system of whoever opens it
    Given I made a comic from the article "https://example.com/article"
    And I chose "Dark" from the "Theme" menu
    When I download it and open the file with a light, then a dark colour scheme on my system
    Then the file is light, then dark
    And it has no "Theme" menu
