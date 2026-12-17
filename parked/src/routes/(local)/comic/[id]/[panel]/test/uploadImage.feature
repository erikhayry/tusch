Feature: Upload my own image

  @REQ-584-2
  Scenario: An uploaded image replaces the panel's image and the old one can be restored
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1 and upload a PNG image
    Then panel 1 shows my image and offers "Restore previous image"
    When I restore the previous image
    Then the generated image is back, and the file of my image is deleted

  @REQ-584-8
  Scenario: An uploaded cover replaces the cover and the old one can be restored
    Given I made a comic from the article "https://example.com/article"
    When I upload a 300 by 400 PNG image as the cover
    Then the comic page shows my image as the portrait cover, described by the comic's title
    When I restore the previous cover
    Then the comic page shows the cover it had before, with all its variants

  @REQ-584-9
  Scenario: The reader shows uploaded images
    Given I made a comic from the article "https://example.com/article"
    And I uploaded a PNG image as the cover and as panel 1's image
    When I read the comic
    Then the cover and panel 1 show my images
