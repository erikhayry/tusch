Feature: Small copies of images

  @REQ-902-1
  Scenario: Every saved image keeps a small copy beside it
    Given I made a comic from the article "https://example.com/article"
    When I generate an image for panel 1
    Then the cover, panel 1's image and each character's pictures each have a small copy kept beside them

  @REQ-902-5
  Scenario: An image without a small copy gets one the first time it is shown
    Given I made a comic whose small image copies the browser lost
    When I open its comic page
    Then its images show in full
    And each image shown has a small copy kept beside it again, also after I reload

  @REQ-902-6
  Scenario Outline: A small copy goes with its image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When <action>
    Then <files>

    Examples:
      | action                                   | files                                                    |
      | I generate a new image for panel 1 twice | the first image's small copy is deleted with it          |
      | I delete it from my library              | none of the comic's images or their small copies is left |
